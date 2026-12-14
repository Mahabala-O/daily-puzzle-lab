/**
 * Pub Argument v2 daily set: ten rounds of five kinds, the same for
 * everyone, seeded from the day number only. Also grading for every kind,
 * and the naive-player simulator the difficulty is measured with.
 *
 * Mix: 3 higher-or-lower, 2 pub claims, 2 spec sheets, 2 orders, 1 guess;
 * never the same kind twice running; the first round is higher-or-lower.
 * Difficulty ramps from medium (round 1) to hard (round 10). No car twice
 * in a day unless the pool forces it; no stat compared more than twice.
 */
import { STAT_KEYS, type ClaimAnswer, type GuessAnswer, type HlAnswer, type OrderAnswer, type PubCar, type Round, type RoundAnswer, type RoundType, type SheetAnswer, type StatKey } from './types.ts';
import { hashSeed, mulberry32, shuffle, type Rng } from './pairs.ts';
import { winner } from './questions.ts';
import { naiveRight } from './heuristics.ts';
import {
  carMap, claimTruth, genClaim, genGuess, genHl, genOrder, genSheet, GUESS_STATS, guessScale, guessScore, naiveClaim, naiveGuess, naiveOrder,
  naiveSheet, orderScore, roundCars, roundStats, sortBest, type GenCtx,
} from './rounds.ts';

export const DAILY_ROUNDS = 10;
/** How many of each kind a day deals. */
export const MIX: Readonly<Record<RoundType, number>> = { hl: 3, claim: 2, sheet: 2, order: 2, guess: 1 };
/** No stat is compared more than this many times in one day (a two-part claim counts both). */
export const MAX_PER_STAT = 2;
/** Round labels for the strip and the end screen (kept in types.ts so the stats page can read them without the engine). */
export { ROUND_LABELS } from './types.ts';

/** Difficulty for round i of n: medium (0.55) at the start, hard (0.98) at the end. */
export function difficulty(i: number, n = DAILY_ROUNDS): number {
  return 0.55 + (0.43 * i) / Math.max(1, n - 1);
}

/** The order of kinds: as MIX, never the same kind twice running, higher-or-lower first. */
export function typeSchedule(rng: Rng): RoundType[] {
  const bag = (Object.keys(MIX) as RoundType[]).flatMap((t) => Array.from({ length: MIX[t] }, () => t));
  for (;;) {
    const s = shuffle(rng, [...bag]);
    if (s[0] === 'hl' && s.every((t, i) => i === 0 || s[i - 1] !== t)) return s;
  }
}

/** The stats a kind of round can be asked about. */
const STATS_FOR: Readonly<Record<RoundType, readonly StatKey[]>> = {
  hl: STAT_KEYS, claim: STAT_KEYS, order: STAT_KEYS, guess: GUESS_STATS, sheet: [],
};

function dealOne(cars: readonly PubCar[], rng: Rng, type: RoundType, d: number, used: Set<string>, count: Map<StatKey, number>, lastStat: StatKey | null, truth: boolean, recent: ReadonlyMap<string, number>): Round | null {
  const ctx: GenCtx = { cars, rng, used, recent };
  if (type === 'sheet') return genSheet(ctx, d);
  // Least-used stats first, then a change of subject, then random.
  const free = STATS_FOR[type].filter((k) => (count.get(k) ?? 0) < MAX_PER_STAT);
  const ranked = shuffle(rng, [...free]).sort((x, y) => (count.get(x) ?? 0) - (count.get(y) ?? 0) || Number(x === lastStat) - Number(y === lastStat));
  for (const stat of ranked) {
    let r: Round | null = null;
    if (type === 'hl') r = genHl(ctx, stat, d);
    else if (type === 'order') r = genOrder(ctx, stat, d);
    else if (type === 'guess') r = genGuess(ctx, stat, d);
    else if (type === 'claim') {
      const second = free.filter((k) => k !== stat && (count.get(k) ?? 0) < MAX_PER_STAT);
      r = genClaim(ctx, stat, d, truth, second);
    }
    if (r) return r;
  }
  return null;
}

/**
 * Days are dealt in weeks of this many, and within a week each day knows
 * which cars the days before it used, so the same few cars don't come up
 * day after day. (Only within a week: day 1 of a week needs no history, so
 * any day can be dealt from its number alone, cheaply.)
 */
export const RECENT_WEEK = 7;
/** How much an appearance a day earlier counts against a car, relative to yesterday's. */
export const RECENT_DECAY = 0.95;

const dealt = new WeakMap<readonly PubCar[], Map<number, Round[]>>();
function dealtDay(cars: readonly PubCar[], day: number): Round[] {
  let m = dealt.get(cars);
  if (!m) dealt.set(cars, (m = new Map()));
  let rs = m.get(day);
  if (!rs) m.set(day, (rs = dealDay(cars, day)));
  return rs;
}

/** How much each car was seen earlier in this day's week: 1 for yesterday, decaying by RECENT_DECAY a day. */
export function recentUse(cars: readonly PubCar[], day: number): Map<string, number> {
  const start = day - ((((day - 1) % RECENT_WEEK) + RECENT_WEEK) % RECENT_WEEK);
  const out = new Map<string, number>();
  for (let d = start; d < day; d++) {
    const w = Math.pow(RECENT_DECAY, day - 1 - d);
    for (const id of dealtDay(cars, d).flatMap(roundCars)) out.set(id, (out.get(id) ?? 0) + w);
  }
  return out;
}

/**
 * The day's ten rounds. Seeded from the day number only (and the earlier
 * days of its week, which are too), so the same for everyone. Throws only
 * if the data can't make a day at all.
 */
export function dailyRounds(cars: readonly PubCar[], day: number): Round[] {
  return structuredClone(dealtDay(cars, day));
}

function dealDay(cars: readonly PubCar[], day: number): Round[] {
  const recent = recentUse(cars, day);
  const rng = mulberry32(hashSeed(`pub-argument:v2:day:${day}`));
  // One coin for the day's claims, tossed before anything else: one claim is true and the other false.
  const firstTrue = rng() < 0.5;
  for (let attempt = 0; attempt < 40; attempt++) {
    const types = typeSchedule(rng);
    const used = new Set<string>();
    const count = new Map<StatKey, number>();
    const rounds: Round[] = [];
    let lastStat: StatKey | null = null;
    let claims = 0;
    for (let i = 0; i < types.length; i++) {
      const d = difficulty(i);
      const truth = claims === 0 ? firstTrue : !firstTrue;
      // Only when today's cars run out may a car come back (an order needs four).
      const r = dealOne(cars, rng, types[i], d, used, count, lastStat, truth, recent) ?? (attempt >= 20 ? dealOne(cars, rng, types[i], d, new Set(), count, lastStat, truth, recent) : null);
      if (!r) break;
      if (r.type === 'claim') claims++;
      rounds.push(r);
      for (const id of roundCars(r)) used.add(id);
      for (const k of roundStats(r)) count.set(k, (count.get(k) ?? 0) + 1);
      const ks = roundStats(r);
      if (ks.length) lastStat = ks[ks.length - 1];
    }
    if (rounds.length === DAILY_ROUNDS) return rounds;
  }
  throw new Error(`Pub Argument: no daily set for day ${day}`);
}

/* ------------------------------------------------------------- grading */

/** Higher or lower: pick 0 = car a, 1 = car b. */
export function gradeHl(cars: readonly PubCar[], r: Extract<Round, { type: 'hl' }>, pick: 0 | 1): HlAnswer {
  const m = carMap(cars);
  const correct = winner(r.stat, m.get(r.a)!, m.get(r.b)!) === pick;
  return { pick, correct, score: correct ? 1 : 0 };
}
/** Pub claim: pick 0 = "Rubbish", 1 = "True". */
export function gradeClaim(cars: readonly PubCar[], r: Extract<Round, { type: 'claim' }>, pick: 0 | 1): ClaimAnswer {
  const correct = claimTruth(cars, r) === (pick === 1);
  return { pick, correct, score: correct ? 1 : 0 };
}
/** Spec sheet: pick is the index into `options`. */
export function gradeSheet(r: Extract<Round, { type: 'sheet' }>, pick: 0 | 1 | 2): SheetAnswer {
  const correct = r.options[pick] === r.answer;
  return { pick, correct, score: correct ? 1 : 0 };
}
/** In order: the player's order, best first. 1 exact, 0.5 one neighbour swap off, else 0. */
export function gradeOrder(cars: readonly PubCar[], r: Extract<Round, { type: 'order' }>, order: readonly string[]): OrderAnswer {
  const truth = sortBest(r.stat, r.cars.map((id) => carMap(cars).get(id)!)).map((c) => c.id);
  const valid = order.length === 4 && new Set(order).size === 4 && order.every((id) => r.cars.includes(id));
  const score = valid ? orderScore(truth, order) : 0;
  return { order: [...order] as OrderAnswer['order'], correct: score === 1, score };
}
/** Guess the figure: the guess is in the car's own unit for the stat. */
export function gradeGuess(cars: readonly PubCar[], r: Extract<Round, { type: 'guess' }>, guess: number): GuessAnswer {
  const s = carMap(cars).get(r.car)!.stats[r.stat]!;
  const score = guessScore(r.stat, s.value, guess);
  return { guess, correct: score === 1, score };
}

/* ------------------------------------------------------------- players */

/** The answer someone who knows every figure gives. */
export function oracleAnswer(cars: readonly PubCar[], r: Round): RoundAnswer {
  const m = carMap(cars);
  switch (r.type) {
    case 'hl': return gradeHl(cars, r, winner(r.stat, m.get(r.a)!, m.get(r.b)!));
    case 'claim': return gradeClaim(cars, r, claimTruth(cars, r) ? 1 : 0);
    case 'sheet': return gradeSheet(r, r.options.indexOf(r.answer) as 0 | 1 | 2);
    case 'order': return gradeOrder(cars, r, sortBest(r.stat, r.cars.map((id) => m.get(id)!)).map((c) => c.id));
    case 'guess': return gradeGuess(cars, r, m.get(r.car)!.stats[r.stat]!.value);
  }
}

/** The naive player's expected score on a round (rules of thumb only, coin on a tie). */
export function naiveScore(cars: readonly PubCar[], r: Round): number {
  const m = carMap(cars);
  switch (r.type) {
    case 'hl': return naiveRight(r.stat, m.get(r.a)!, m.get(r.b)!);
    case 'claim': return naiveClaim(cars, r);
    case 'sheet': return naiveSheet(cars, r);
    case 'order': return gradeOrder(cars, r, naiveOrder(r.stat, r.cars.map((id) => m.get(id)!))).score;
    case 'guess': {
      const c = m.get(r.car)!;
      return guessScore(r.stat, c.stats[r.stat]!.value, naiveGuess(cars, c, r.stat));
    }
  }
}

/** A random player's expected score (for comparison). */
export function randomScore(r: Round): number {
  switch (r.type) {
    case 'hl': case 'claim': return 0.5;
    case 'sheet': return 1 / 3;
    case 'order': return (1 + 0.5 * 3) / 24;
    case 'guess': return 0;
  }
}

/** The slider for a guess round, in the car's unit. */
export function guessScaleFor(cars: readonly PubCar[], r: Extract<Round, { type: 'guess' }>) {
  return guessScale(r.stat, carMap(cars).get(r.car)!.stats[r.stat]!.unit);
}

