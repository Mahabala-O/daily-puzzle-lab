/**
 * Pub Argument "Keep arguing": winner-stays-on higher-or-lower. Challengers
 * come from the trick pool (pairs a casual player's rules of thumb don't
 * settle). Each round a weighted coin decides whether the rules of thumb
 * point the right way or not, so neither "back the obvious one" nor "back
 * the underdog" wins a run on its own; the streak makes it harder by
 * closing the gap and the class difference instead. Pure and seeded.
 */
import { STAT_KEYS, type EndlessRun, type Pairing, type PubCar, type StatKey } from './types.ts';
import { winner } from './questions.ts';
import { buildPool, hashSeed, mulberry32, orient, pick, type Rng } from './pairs.ts';
import { leaks, trickPool, type TrickPair } from './rounds.ts';

/** How many recent ids a new challenger avoids. */
export const RECENT = 12;
/** A champion that has won this many rounds in a row retires, and a fresh pair comes on. */
export const MAX_WINS = 6;
/** Chance that a round's rules of thumb point the right way (the rest mislead or split). */
export const ENDLESS_RIGHT = 0.4;
/**
 * How the cylinder and engine-size questions are weighted against the
 * others when picking a stat: most cars can be asked them against most
 * others, so unweighted they would be most of the run.
 */
export const STAT_WEIGHT: Readonly<Record<StatKey, number>> = {
  power: 1, torque: 1, accel: 1, topSpeed: 1, curbWeight: 1.2, displacement: 0.45, cylinders: 0.45, produced: 1,
};

/** Target hardness rank within a round's set (0 easiest … 1 hardest): from START, up by STEP a round, to MAX. */
export const ENDLESS_START = 0.15;
export const ENDLESS_STEP = 0.07;
export const ENDLESS_MAX = 0.97;

export function endlessTarget(streak: number): number {
  return Math.min(ENDLESS_MAX, ENDLESS_START + streak * ENDLESS_STEP);
}

const stepRng = (seed: number, step: number) => mulberry32(hashSeed(`pub-argument:endless:${seed}:${step}`));

/** A fresh seed for a new run (not for the daily: that comes from the day number). */
export function newSeed(): number {
  return (Math.random() * 4294967296) >>> 0;
}

/** A stat from those offered, weighted by STAT_WEIGHT. */
function pickStat<T>(rng: Rng, options: readonly (readonly [StatKey, T])[]): readonly [StatKey, T] {
  const total = options.reduce((s, [k]) => s + STAT_WEIGHT[k], 0);
  let x = rng() * total;
  for (const o of options) { x -= STAT_WEIGHT[o[0]]; if (x < 0) return o; }
  return options[options.length - 1];
}

/**
 * Of a stat's pairs, the ones this round draws from: the coin says whether
 * the rules of thumb should point right (naive 1) or not (naive < 1).
 * `first` asks for a split call (naive 0.5) to open a run.
 */
function kindOf(rng: Rng, ps: readonly TrickPair[], first: boolean): TrickPair[] {
  const want = first ? [(p: TrickPair) => p.t.naive === 0.5, (p: TrickPair) => p.t.naive < 1]
    : rng() < ENDLESS_RIGHT ? [(p: TrickPair) => p.t.naive === 1] : [(p: TrickPair) => p.t.naive < 1];
  for (const f of want) {
    const xs = ps.filter(f);
    if (xs.length) return xs;
  }
  return [...ps];
}

/** One pair near hardness rank `target` within the set (closer gaps, closer classes as it rises). */
function nearHard(rng: Rng, ps: readonly TrickPair[], target: number): TrickPair {
  const sorted = [...ps].sort((x, y) => x.hard - y.hard || x.rel - y.rel || (x.a.id + x.b.id < y.a.id + y.b.id ? -1 : 1));
  const k = Math.round(Math.max(0, Math.min(1, target)) * (sorted.length - 1));
  const w = Math.max(2, Math.round(sorted.length * 0.06));
  return pick(rng, sorted.slice(Math.max(0, k - w), Math.min(sorted.length, k + w + 1)));
}

/** A fresh pair (no champion): a weighted stat, the coin, a pair near the streak's target. */
function freshPair(cars: readonly PubCar[], rng: Rng, banned: ReadonlySet<string>, streak: number, first: boolean, lastStat?: StatKey): Pairing {
  const tp = trickPool(cars);
  const options = STAT_KEYS.map((k) => [k, tp.byStat[k].filter((p) => !banned.has(p.a.id) && !banned.has(p.b.id))] as const).filter(([, ps]) => ps.length);
  const fresh = options.filter(([k]) => k !== lastStat);
  const [, ps] = pickStat(rng, fresh.length ? fresh : options);
  return orient(rng, nearHard(rng, kindOf(rng, ps, first), endlessTarget(streak)));
}

/** The first round of a run: a split call (the rules of thumb disagree), at the easy end of the gaps. */
export function startEndless(cars: readonly PubCar[], seed: number): EndlessRun {
  const round = freshPair(cars, stepRng(seed, 0), new Set(), 0, true);
  return { seed, step: 0, streak: 0, round, recent: [round.a, round.b], over: false };
}

/**
 * The next challenger for `champion`: a weighted random stat the champion
 * can be asked about fairly and not obviously (not the stat just asked,
 * when there's another), a challenger that is neither the champion nor
 * `previous` (the car just beaten) nor recently seen. Falls back to looser
 * exclusions, then to non-tricky fair pairs, then to a fresh pair, so a run
 * can always continue. A champion that has won MAX_WINS in a row (`wins`)
 * retires, and a fresh pair comes on.
 */
export function challenger(cars: readonly PubCar[], seed: number, step: number, champion: string, previous: string, recent: readonly string[], streak: number, lastStat?: StatKey, wins = 0): Pairing {
  const pool = buildPool(cars);
  const tp = trickPool(cars);
  const rng = stepRng(seed, step);
  const target = endlessTarget(streak);
  if (wins < MAX_WINS) {
    const other = (p: { a: PubCar; b: PubCar }) => (p.a.id === champion ? p.b.id : p.a.id);
    const tiers = [new Set([champion, previous, ...recent]), new Set([champion, previous])];
    // Tricky partners first; a champion with none left may face any fair one (never one whose name gives the figure).
    const tricky = tp.partners.get(champion) ?? {}, any = pool.partners.get(champion) ?? {};
    for (const loose of [false, true]) {
      for (const banned of tiers) {
        const options = STAT_KEYS.map((k) => [k, ((loose ? any[k] : tricky[k]) ?? []).filter((p) => !banned.has(other(p)) && !leaks(p.a, k) && !leaks(p.b, k))] as const)
          .filter(([, ps]) => ps.length);
        if (!options.length) continue;
        const fresh = options.filter(([k]) => k !== lastStat);
        const [stat, ps] = pickStat(rng, fresh.length ? fresh : options);
        const set = loose ? (ps as readonly { a: PubCar; b: PubCar }[]) : kindOf(rng, ps as unknown as readonly TrickPair[], false);
        const p = loose ? pick(rng, set) : nearHard(rng, set as TrickPair[], target);
        return { a: champion, b: other(p), stat };
      }
    }
  }
  // Retired, or no fair partner left: a fresh pair, without the two just on.
  return freshPair(cars, rng, new Set([champion, previous, ...recent]), streak, false, lastStat);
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
 * challenger comes in, the streak grows; after MAX_WINS in a row it
 * retires for a fresh pair. Wrong: the run is over.
 */
export function answerEndless(cars: readonly PubCar[], run: EndlessRun, pick: 0 | 1): EndlessRun {
  if (run.over) return run;
  run = withoutPrev(run);
  const right = rightAnswer(cars, run.round);
  const correct = pick === right;
  if (!correct) return { ...run, over: true, last: { pick, correct } };
  const champion = right === 0 ? run.round.a : run.round.b;
  const loser = right === 0 ? run.round.b : run.round.a;
  const wins = (run.champion === champion ? (run.wins ?? 1) : 0) + 1;
  const step = run.step + 1, streak = run.streak + 1;
  const next = challenger(cars, run.seed, step, champion, loser, run.recent, streak, run.round.stat, wins);
  // Keep the champion where it was sitting.
  const round = next.a === champion && right === 1 ? { a: next.b, b: champion, stat: next.stat }
    : next.b === champion && right === 0 ? { a: champion, b: next.a, stat: next.stat } : next;
  const recent = [...run.recent, round.a, round.b].filter((id, i, xs) => xs.lastIndexOf(id) === i).slice(-RECENT);
  const stays = round.a === champion || round.b === champion;
  return { seed: run.seed, step, streak, round, recent, over: false, last: { pick, correct }, prev: run.round, ...(stays ? { champion, wins } : {}) };
}
